import type { FlightFilter } from "@/lib/api/roster-platform/flight-roster/types";

/**
 * Props every Flight Roster view receives from the page. Station, timezone and LT / UTC come
 * from useRosterContext(); the active view / week mode from useFlightView(); opening the flight
 * detail panel from useFlightSelection().openFlight(id).
 */
export interface FlightViewProps {
  /** The shared filter, already resolved from the URL (dateFrom–dateTo = the day, or Mon–Sun in the week view) */
  filter: FlightFilter;
  /** Changes only the given keys and writes them to the URL (dateFrom → ?date=) */
  onFilterChange: (patch: Partial<FlightFilter>) => void;
}
