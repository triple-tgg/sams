"use client";

import { useMemo } from "react";
import {
  positionLevelAmo145Api,
  positionLevelApi,
  staffDivisionApi,
  staffJobTitleApi,
  staffUnitApi,
} from "@/lib/api/master/code-name-master";
import { useCodeNameMasterList } from "@/lib/api/master/code-name-master.hooks";
import { useStaffDepartmentPositions, useStaffDepartments } from "@/lib/api/master/organization.hooks";
import {
  useStaffDepartmentAmo145s,
  useStaffDepartmentPositionAmo145s,
} from "@/lib/api/master/organization-amo145.hooks";
import type { IdOption } from "./OptionCombobox";

/** A position option, with the department it belongs to */
export type PositionOption = IdOption & { departmentId: number | null };

type MasterRow = { id: number; code: string | null; name: string | null; isdelete?: boolean };

export const refLabel = (row?: { code: string | null; name: string | null } | null): string =>
  row?.name?.trim() || row?.code?.trim() || "";

const byLabel = (a: IdOption, b: IdOption) => a.label.localeCompare(b.label);

const toOptions = (rows?: MasterRow[] | null): IdOption[] =>
  (rows ?? [])
    .filter((r) => r.isdelete !== true)
    .map((r) => ({ id: r.id, label: refLabel(r) || `ID ${r.id}` }))
    .sort(byLabel);

/** Loads every master list that a department mapping can link to. */
export function useMappingOptions() {
  const units = useCodeNameMasterList(staffUnitApi);
  const divisions = useCodeNameMasterList(staffDivisionApi);
  const jobTitles = useCodeNameMasterList(staffJobTitleApi);
  const levels = useCodeNameMasterList(positionLevelApi);
  const amoLevels = useCodeNameMasterList(positionLevelAmo145Api);
  const departments = useStaffDepartments();
  const positions = useStaffDepartmentPositions();
  const amoDepartments = useStaffDepartmentAmo145s();
  const amoPositions = useStaffDepartmentPositionAmo145s();

  const queries = [units, divisions, jobTitles, levels, amoLevels, departments, positions, amoDepartments, amoPositions];

  return {
    isLoading: queries.some((q) => q.isLoading),
    isError: queries.some((q) => q.isError),
    refetch: () => queries.filter((q) => q.isError).forEach((q) => q.refetch()),
    units: useMemo(() => toOptions(units.data?.responseData), [units.data]),
    divisions: useMemo(() => toOptions(divisions.data?.responseData), [divisions.data]),
    jobTitles: useMemo(() => toOptions(jobTitles.data?.responseData), [jobTitles.data]),
    levels: useMemo(() => toOptions(levels.data?.responseData), [levels.data]),
    amoLevels: useMemo(() => toOptions(amoLevels.data?.responseData), [amoLevels.data]),
    departments: useMemo(() => toOptions(departments.data?.responseData), [departments.data]),
    amoDepartments: useMemo(() => toOptions(amoDepartments.data?.responseData), [amoDepartments.data]),
    positions: useMemo<PositionOption[]>(
      () =>
        (positions.data?.responseData ?? [])
          .filter((p) => p.isdelete !== true)
          .map((p) => ({ id: p.id, label: refLabel(p) || `ID ${p.id}`, departmentId: p.staffDepartmentId ?? null }))
          .sort(byLabel),
      [positions.data]
    ),
    amoPositions: useMemo<PositionOption[]>(
      () =>
        (amoPositions.data?.responseData ?? [])
          .filter((p) => p.isdelete !== true)
          .map((p) => ({
            id: p.id,
            label: refLabel(p) || `ID ${p.id}`,
            departmentId: p.staffDepartmentAmo145Id ?? null,
          }))
          .sort(byLabel),
      [amoPositions.data]
    ),
  };
}

export type MappingOptions = ReturnType<typeof useMappingOptions>;
