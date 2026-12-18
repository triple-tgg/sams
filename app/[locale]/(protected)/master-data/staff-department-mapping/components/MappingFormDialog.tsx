"use client";

import { useState } from "react";
import { Loader2, Network } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  defaultDisplayPosition,
  type StaffDepartmentMapping,
  type StaffDepartmentMappingFormValues,
  type StaffDepartmentMappingIds,
} from "@/lib/api/master/staff-department-mapping";
import { formatDateTime } from "../../_components/CodeNameMasterFormDialog";
import OptionCombobox, { type IdOption } from "./OptionCombobox";
import { refLabel, type MappingOptions } from "./useMappingOptions";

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
  displayPosition: item?.displayPosition ?? "",
  staffUnitId: item?.staffUnitId ?? null,
  staffDivisionId: item?.staffDivisionId ?? null,
  staffDepartmentId: item?.staffDepartmentId ?? null,
  // No longer on the form: an existing mapping keeps the Position it was saved with
  staffDepartmentPositionId: item?.staffDepartmentPositionId ?? null,
  staffDepartmentPositionLevelId: item?.staffDepartmentPositionLevelId ?? null,
  staffJobTitleId: item?.staffJobTitleId ?? null,
  isAmo145: item?.isAmo145 ?? false,
  staffDepartmentAmo145Id: item?.staffDepartmentAmo145Id ?? null,
  staffDepartmentPositionAmo145Id: item?.staffDepartmentPositionAmo145Id ?? null,
  staffDepartmentPositionLevelAmo145Id: item?.staffDepartmentPositionLevelAmo145Id ?? null,
  staffDepartmentPositionAmo145IdReportTo: item?.staffDepartmentPositionAmo145IdReportTo ?? null,
});


const MappingFormDialog = ({ mode, item, options, isSaving = false, onClose, onSubmit }: Props) => {
  const [values, setValues] = useState(() => initialValues(item));
  const [touched, setTouched] = useState(false);
  // Position Display follows Job Title + Position Level until the user types their own text.
  // An empty field (new mapping, or one saved without it) follows again.
  const [displayFollows, setDisplayFollows] = useState(() => !item?.displayPosition?.trim());

  const isView = mode === "view";
  const disabled = isView || isSaving;
  const positionIdError = values.positionId.trim() ? "" : "Position ID is required";

  const patch = (next: Partial<StaffDepartmentMappingFormValues>) => setValues((v) => ({ ...v, ...next }));

  const nameOf = (list: IdOption[], id: number | null) =>
    id === null ? "" : (list.find((o) => o.id === id)?.label ?? "");

  /** Job Title or Position Level changed: refill Position Display unless the user wrote their own */
  const patchDisplaySource = (
    next: Partial<Pick<StaffDepartmentMappingFormValues, "staffJobTitleId" | "staffDepartmentPositionLevelId">>
  ) => {
    if (!displayFollows) return patch(next);
    const merged = { ...values, ...next };
    patch({
      ...next,
      displayPosition: defaultDisplayPosition(
        nameOf(options.jobTitles, merged.staffJobTitleId),
        nameOf(options.levels, merged.staffDepartmentPositionLevelId)
      ),
    });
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

  const title = mode === "add" ? "Add Mapping" : mode === "edit" ? "Edit Mapping" : "Mapping Details";
  const subtitle =
    mode === "view"
      ? "Where this position sits in the Organization Chart."
      : "Link a Position ID to its unit, division, department, job title and level.";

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
          {field("staffDivisionId", "Division", options.divisions, item?.staffDivisionObj)}
          {field("staffDepartmentId", "Department", options.departments, item?.staffDepartmentObj)}
          {field("staffJobTitleId", "Job Title", options.jobTitles, item?.staffJobTitleObj, (value) =>
            patchDisplaySource({ staffJobTitleId: value })
          )}
          {field(
            "staffDepartmentPositionLevelId",
            "Position Level",
            options.levels,
            item?.staffDepartmentPositionLevelObj,
            (value) => patchDisplaySource({ staffDepartmentPositionLevelId: value })
          )}
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="mapping-display-position">Position Display</Label>
            <Input
              id="mapping-display-position"
              value={values.displayPosition ?? ""}
              onChange={(e) => {
                setDisplayFollows(!e.target.value.trim());
                patch({ displayPosition: e.target.value });
              }}
              placeholder={isView ? "-" : "Job Title + Position Level"}
              disabled={disabled}
            />
            {!isView && (
              <p className="text-xs text-muted-foreground">
                Filled from Job Title and Position Level. Type to use your own name.
              </p>
            )}
          </div>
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
                item?.staffDepartmentAmo145Obj
              )}
              {field(
                "staffDepartmentPositionAmo145Id",
                "Position (AMO145)",
                options.amoPositions,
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
