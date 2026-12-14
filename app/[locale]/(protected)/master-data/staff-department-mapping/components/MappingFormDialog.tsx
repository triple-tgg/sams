"use client";

import { useState } from "react";
import { Loader2, Network } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type {
  StaffDepartmentMapping,
  StaffDepartmentMappingFormValues,
  StaffDepartmentMappingIds,
} from "@/lib/api/master/staff-department-mapping";
import { formatDateTime } from "../../_components/CodeNameMasterFormDialog";
import OptionCombobox, { type IdOption } from "./OptionCombobox";
import { refLabel, type MappingOptions, type PositionOption } from "./useMappingOptions";

type Props = {
  mode: "add" | "edit" | "view";
  /** The saved row (edit / view). The form reads it once, when it mounts. */
  item?: StaffDepartmentMapping | null;
  options: MappingOptions;
  isSaving?: boolean;
  onClose: () => void;
  onSubmit?: (values: StaffDepartmentMappingFormValues) => void;
};

const initialValues = (item?: StaffDepartmentMapping | null): StaffDepartmentMappingFormValues => ({
  positionId: item?.positionId ?? "",
  staffUnitId: item?.staffUnitId ?? null,
  staffDepartmentId: item?.staffDepartmentId ?? null,
  staffDepartmentPositionId: item?.staffDepartmentPositionId ?? null,
  staffDepartmentPositionLevelId: item?.staffDepartmentPositionLevelId ?? null,
  isAmo145: item?.isAmo145 ?? false,
  staffDepartmentAmo145Id: item?.staffDepartmentAmo145Id ?? null,
  staffDepartmentPositionAmo145Id: item?.staffDepartmentPositionAmo145Id ?? null,
  staffDepartmentPositionLevelAmo145Id: item?.staffDepartmentPositionLevelAmo145Id ?? null,
  staffDepartmentPositionAmo145IdReportTo: item?.staffDepartmentPositionAmo145IdReportTo ?? null,
});

/** Positions of the chosen department, or every position when none is chosen */
const positionsOf = (positions: PositionOption[], departmentId: number | null) =>
  departmentId === null ? positions : positions.filter((p) => p.departmentId === departmentId);

const MappingFormDialog = ({ mode, item, options, isSaving = false, onClose, onSubmit }: Props) => {
  const [values, setValues] = useState(() => initialValues(item));
  const [touched, setTouched] = useState(false);

  const isView = mode === "view";
  const disabled = isView || isSaving;
  const positionIdError = values.positionId.trim() ? "" : "Position ID is required";

  const patch = (next: Partial<StaffDepartmentMappingFormValues>) => setValues((v) => ({ ...v, ...next }));

  // Choosing another department clears a position that does not belong to it
  const changeDepartment = (
    departmentId: number | null,
    departmentKey: keyof StaffDepartmentMappingIds,
    positionKey: keyof StaffDepartmentMappingIds,
    positions: PositionOption[]
  ) => {
    const position = positions.find((p) => p.id === values[positionKey]);
    const keep = departmentId === null || position?.departmentId === departmentId;
    patch({ [departmentKey]: departmentId, ...(keep ? {} : { [positionKey]: null }) });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (positionIdError || !onSubmit) return;
    onSubmit(values);
  };

  const field = (
    key: keyof StaffDepartmentMappingIds,
    label: string,
    list: IdOption[],
    ref: { id: number; code: string | null; name: string | null } | null | undefined,
    onChange: (value: number | null) => void = (value) => patch({ [key]: value })
  ) => (
    <div className="space-y-2">
      <Label htmlFor={`mapping-${key}`}>{label}</Label>
      <OptionCombobox
        id={`mapping-${key}`}
        value={values[key]}
        options={list}
        fallbackLabel={ref && ref.id === values[key] ? refLabel(ref) : undefined}
        placeholder={isView ? "-" : `Select ${label.replace(" (AMO145)", "").toLowerCase()}`}
        disabled={disabled}
        isLoading={options.isLoading}
        onChange={onChange}
      />
    </div>
  );

  const title = mode === "add" ? "Add Department Mapping" : mode === "edit" ? "Edit Department Mapping" : "Department Mapping";
  const subtitle =
    mode === "view"
      ? "Department mapping details."
      : "Link a Position ID to its unit, department, position and level.";

  return (
    <form onSubmit={handleSubmit} noValidate className="flex max-h-[80vh] flex-col">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <Network className="h-5 w-5 text-primary" />
          {title}
        </DialogTitle>
        <DialogDescription>{subtitle}</DialogDescription>
      </DialogHeader>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-1 py-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="mapping-position-id">
              Position ID {!isView && <span className="text-destructive">*</span>}
            </Label>
            <Input
              id="mapping-position-id"
              value={values.positionId}
              onChange={(e) => patch({ positionId: e.target.value })}
              disabled={disabled}
              aria-invalid={touched && !!positionIdError}
              autoFocus={!isView}
            />
            {touched && positionIdError && <p className="text-xs text-destructive">{positionIdError}</p>}
          </div>
          {field("staffUnitId", "Unit", options.units, item?.staffUnitObj)}
          {field("staffDepartmentId", "Department", options.departments, item?.staffDepartmentObj, (id) =>
            changeDepartment(id, "staffDepartmentId", "staffDepartmentPositionId", options.positions)
          )}
          {field(
            "staffDepartmentPositionId",
            "Position",
            positionsOf(options.positions, values.staffDepartmentId),
            item?.staffDepartmentPositionObj
          )}
          {field(
            "staffDepartmentPositionLevelId",
            "Position Level",
            options.levels,
            item?.staffDepartmentPositionLevelObj
          )}
        </div>

        <div className="rounded-md border">
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <div>
              <Label htmlFor="mapping-amo145">AMO145</Label>
              <p className="text-xs text-muted-foreground">This position is also part of the AMO145 organization.</p>
            </div>
            <Switch
              id="mapping-amo145"
              checked={values.isAmo145}
              onCheckedChange={(checked) => patch({ isAmo145: checked })}
              disabled={disabled}
            />
          </div>
          {values.isAmo145 && (
            <div className="grid gap-4 border-t px-4 py-4 sm:grid-cols-2">
              {field(
                "staffDepartmentAmo145Id",
                "Department (AMO145)",
                options.amoDepartments,
                item?.staffDepartmentAmo145Obj,
                (id) =>
                  changeDepartment(
                    id,
                    "staffDepartmentAmo145Id",
                    "staffDepartmentPositionAmo145Id",
                    options.amoPositions
                  )
              )}
              {field(
                "staffDepartmentPositionAmo145Id",
                "Position (AMO145)",
                positionsOf(options.amoPositions, values.staffDepartmentAmo145Id),
                item?.staffDepartmentPositionAmo145Obj
              )}
              {field(
                "staffDepartmentPositionLevelAmo145Id",
                "Position Level (AMO145)",
                options.amoLevels,
                item?.staffDepartmentPositionLevelAmo145Obj
              )}
              {field(
                "staffDepartmentPositionAmo145IdReportTo",
                "Reports To (AMO145)",
                options.amoPositions,
                item?.staffDepartmentPositionAmo145IdReportToObj
              )}
            </div>
          )}
        </div>

        {isView && item && (
          <div className="grid grid-cols-2 gap-4 border-t pt-4 text-sm">
            <div>
              <span className="text-muted-foreground">Created By</span>
              <p className="font-medium">{item.createdby || "-"}</p>
            </div>
            <div>
              <span className="text-muted-foreground">Created Date</span>
              <p className="font-medium">{formatDateTime(item.createddate)}</p>
            </div>
            <div>
              <span className="text-muted-foreground">Updated By</span>
              <p className="font-medium">{item.updatedby || "-"}</p>
            </div>
            <div>
              <span className="text-muted-foreground">Updated Date</span>
              <p className="font-medium">{formatDateTime(item.updateddate)}</p>
            </div>
          </div>
        )}
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
          {isView ? "Close" : "Cancel"}
        </Button>
        {!isView && (
          <Button type="submit" disabled={isSaving}>
            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {mode === "add" ? "Add Mapping" : "Save Changes"}
          </Button>
        )}
      </DialogFooter>
    </form>
  );
};

export default MappingFormDialog;
