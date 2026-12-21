"use client";

import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useMenuPermission } from "@/hooks/use-menu-permission";
import { MENU } from "@/lib/permission-codes";
import { isRosterMock } from "@/lib/api/roster-platform/common/client";
import { useExportFlights } from "@/lib/api/roster-platform/flight-roster/hooks";
import type { FlightExportRequest, FlightFilter } from "@/lib/api/roster-platform/flight-roster/types";
import { useApiErrorToast } from "./AssignBits";

/** Excel export of a view (#11); `canExport` follows the Flight Roster menu permission */
export function useExport(view: FlightExportRequest["view"]) {
  const t = useTranslations("RosterPlatform.flights");
  const { canExport } = useMenuPermission(MENU.FLIGHT_ROSTER);
  const showError = useApiErrorToast();
  const { mutate, isPending } = useExportFlights();
  const run = (filter: FlightFilter) =>
    mutate(
      { view, filter, language: "en", timeBasis: filter.timeBasis },
      {
        onSuccess: (file) => {
          // The mock has no real file behind the link
          if (isRosterMock()) toast.info(t("exportMock"));
          else window.location.assign(file.fileUrl);
        },
        onError: showError,
      },
    );
  return { canExport, run, isPending };
}
