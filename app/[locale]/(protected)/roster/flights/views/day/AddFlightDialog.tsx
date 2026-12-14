"use client";

/** Add an ad-hoc flight (#39). TODO(roster): the business rule for ad-hoc flights is still open (API spec 01 §10 Q8). */
import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useRosterContext } from "@/components/roster";
import { useCreateAdHocFlight, useFlightFacets } from "@/lib/api/roster-platform/flight-roster/hooks";
import { WORK_TYPES, type WorkType } from "@/lib/api/roster-platform/flight-roster/types";
import { stationLocalToUtc } from "@/lib/roster/time";
import { fieldClass, useApiErrorToast, useFlightFilter } from "../../_shared";
import { EMPTY_REASON, ReasonPicker, cleanReason, useReasonValid } from "../../_shared/AssignBits";

export function AddFlightDialog({ open, onOpenChange, stationCode, date }: { open: boolean; onOpenChange: (o: boolean) => void; stationCode: string; date: string }) {
  const t = useTranslations("RosterPlatform.flights");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto md:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t("addFlight.title")}</DialogTitle>
          <DialogDescription>{t("addFlight.description", { station: stationCode })}</DialogDescription>
        </DialogHeader>
        {open && <Form stationCode={stationCode} date={date} onClose={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

const TEXT_FIELDS = ["airlineCode", "registration", "arrivalFlightNo", "departureFlightNo", "aircraftType", "stand"] as const;

function Form({ stationCode, date, onClose }: { stationCode: string; date: string; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.flights");
  const { timezone, timeDisplay } = useRosterContext();
  const showError = useApiErrorToast();
  const [filter] = useFlightFilter();
  const { data: facets } = useFlightFacets(filter);
  const create = useCreateAdHocFlight();
  const [text, setText] = useState({ airlineCode: "", registration: "", arrivalFlightNo: "", departureFlightNo: "", aircraftType: "", stand: "" });
  const [sta, setSta] = useState(`${date}T12:00`);
  const [std, setStd] = useState(`${date}T13:00`);
  const [workType, setWorkType] = useState<WorkType>("FULL_CRS");
  const [reason, setReason] = useState(EMPTY_REASON);
  const reasonOk = useReasonValid("AD_HOC_FLIGHT", reason);
  const tz = timeDisplay === "UTC" ? "UTC" : timezone;
  const utc = (v: string) => stationLocalToUtc(v.slice(0, 10), v.slice(11, 16), tz);
  const timesOk = !!sta && !!std && std > sta;
  const valid = text.airlineCode.trim() && text.arrivalFlightNo.trim() && text.departureFlightNo.trim() && text.aircraftType.trim() && timesOk && reasonOk;
  const options: Partial<Record<(typeof TEXT_FIELDS)[number], string[]>> = {
    airlineCode: facets?.airlines.map((a) => a.code),
    aircraftType: facets?.aircraftTypes.map((a) => a.code),
  };
  const required = ["airlineCode", "arrivalFlightNo", "departureFlightNo", "aircraftType"];

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        create.mutate(
          {
            stationCode,
            airlineCode: text.airlineCode.trim().toUpperCase(),
            arrivalFlightNo: text.arrivalFlightNo.trim().toUpperCase(),
            departureFlightNo: text.departureFlightNo.trim().toUpperCase(),
            registration: text.registration.trim().toUpperCase() || undefined,
            aircraftTypeCodes: [text.aircraftType.trim().toUpperCase()],
            stand: text.stand.trim() || undefined,
            sta: utc(sta),
            std: utc(std),
            workType,
            reason: cleanReason(reason),
          },
          {
            onSuccess: () => {
              toast.success(t("addFlight.saved"));
              onClose();
            },
            onError: showError,
          },
        );
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {TEXT_FIELDS.map((k) => (
          <label key={k} className="space-y-1 text-sm">
            <span className="font-medium">
              {t(`addFlight.${k}`)} {required.includes(k) && <span className="text-red-600">*</span>}
            </span>
            <input value={text[k]} list={options[k] ? `add-flight-${k}` : undefined} onChange={(e) => setText((p) => ({ ...p, [k]: e.target.value }))} className={fieldClass} />
            {options[k] && (
              <datalist id={`add-flight-${k}`}>
                {options[k]!.map((o) => (
                  <option key={o} value={o} />
                ))}
              </datalist>
            )}
          </label>
        ))}
        <label className="space-y-1 text-sm">
          <span className="font-medium">STA ({timeDisplay})</span>
          <input type="datetime-local" value={sta} onChange={(e) => setSta(e.target.value)} className={fieldClass} />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium">STD ({timeDisplay})</span>
          <input type="datetime-local" value={std} onChange={(e) => setStd(e.target.value)} className={fieldClass} />
        </label>
      </div>
      {!timesOk && <p className="text-xs text-red-700">{t("addFlight.timeOrder")}</p>}
      <label className="block space-y-1 text-sm">
        <span className="font-medium">{t("filter.work")}</span>
        <select value={workType} onChange={(e) => setWorkType(e.target.value as WorkType)} className={fieldClass}>
          {WORK_TYPES.map((w) => (
            <option key={w} value={w}>
              {t(`workType.${w}`)}
            </option>
          ))}
        </select>
      </label>
      <ReasonPicker context="AD_HOC_FLIGHT" value={reason} onChange={setReason} />
      <DialogFooter>
        <Button type="button" size="md" variant="outline" color="secondary" onClick={onClose}>
          {t("cancel")}
        </Button>
        <Button type="submit" size="md" disabled={!valid || create.isPending}>
          {t("addFlight.title")}
        </Button>
      </DialogFooter>
    </form>
  );
}
