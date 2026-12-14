"use client";

import { useEffect, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import type { CodeNameMasterItem } from "@/lib/api/master/code-name-master";
import { utcToLocalDayjs } from "@/lib/utils/flightDatetime";

export type CodeNameFormValues = {
  code: string;
  name: string;
  description: string;
};

type Props = {
  mode: "add" | "edit" | "view";
  /** Entity name in title case, e.g. "Staff Unit" */
  entityLabel: string;
  icon: LucideIcon;
  codePlaceholder?: string;
  namePlaceholder?: string;
  item?: CodeNameMasterItem | null;
  /** Detail is still loading (edit / view) */
  isLoading?: boolean;
  /** Save request is in flight */
  isSaving?: boolean;
  /** Codes already used by other rows (upper-case), for the duplicate check */
  existingCodes?: string[];
  onClose: () => void;
  onSubmit?: (values: CodeNameFormValues) => void;
};

const CODE_MAX = 20;
const NAME_MAX = 200;
const DESCRIPTION_MAX = 500;

/** The API sends UTC without an offset, so convert it to local time for display */
export const formatDateTime = (value?: string | null) =>
  utcToLocalDayjs(value)?.format("DD MMM YYYY, HH:mm") ?? "-";

/** Lower-case a title-case label but keep acronyms, e.g. "position level (AMO145)" */
export const toLowerLabel = (label: string) =>
  label.replace(/\b[A-Z][a-z]+\b/g, (word) => word.toLowerCase());

const CodeNameMasterFormDialog = ({
  mode,
  entityLabel,
  icon: Icon,
  codePlaceholder,
  namePlaceholder,
  item,
  isLoading = false,
  isSaving = false,
  existingCodes = [],
  onClose,
  onSubmit,
}: Props) => {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [touched, setTouched] = useState(false);

  const isView = mode === "view";
  const disabled = isView || isLoading || isSaving;

  useEffect(() => {
    setCode(item?.code ?? "");
    setName(item?.name ?? "");
    setDescription(item?.description ?? "");
    setTouched(false);
  }, [item]);

  const trimmedCode = code.trim();
  const trimmedName = name.trim();
  const codeError = !trimmedCode
    ? "Code is required"
    : existingCodes.includes(trimmedCode.toUpperCase())
      ? "This code is already in use"
      : "";
  const nameError = !trimmedName ? "Name is required" : "";
  const isValid = !codeError && !nameError;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!isValid || !onSubmit) return;
    onSubmit({ code: trimmedCode, name: trimmedName, description: description.trim() });
  };

  const lower = toLowerLabel(entityLabel);
  const title = mode === "add" ? `Add ${entityLabel}` : mode === "edit" ? `Edit ${entityLabel}` : entityLabel;
  const subtitle =
    mode === "add"
      ? `Fill in the details to add a new ${lower}.`
      : mode === "edit"
        ? `Update the ${lower} information.`
        : `${entityLabel} details.`;

  return (
    <form onSubmit={handleSubmit} noValidate>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <Icon className="h-5 w-5 text-primary" />
          {title}
        </DialogTitle>
        <DialogDescription>{subtitle}</DialogDescription>
      </DialogHeader>

      {isLoading ? (
        <div className="space-y-4 py-4">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : (
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="master-code">
              Code {!isView && <span className="text-destructive">*</span>}
            </Label>
            <Input
              id="master-code"
              placeholder={codePlaceholder}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              disabled={disabled}
              maxLength={CODE_MAX}
              aria-invalid={touched && !!codeError}
              autoFocus={!isView}
            />
            {touched && codeError && <p className="text-xs text-destructive">{codeError}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="master-name">
              Name {!isView && <span className="text-destructive">*</span>}
            </Label>
            <Input
              id="master-name"
              placeholder={namePlaceholder}
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={disabled}
              maxLength={NAME_MAX}
              aria-invalid={touched && !!nameError}
            />
            {touched && nameError && <p className="text-xs text-destructive">{nameError}</p>}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="master-description">Description</Label>
              {!isView && (
                <span className="text-xs text-muted-foreground">
                  {description.length}/{DESCRIPTION_MAX}
                </span>
              )}
            </div>
            <Textarea
              id="master-description"
              placeholder={isView ? "-" : "Notes..."}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={disabled}
              maxLength={DESCRIPTION_MAX}
              rows={3}
            />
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
      )}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
          {isView ? "Close" : "Cancel"}
        </Button>
        {!isView && (
          <Button type="submit" disabled={isSaving || isLoading}>
            {isSaving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            {mode === "add" ? `Add ${entityLabel}` : "Save Changes"}
          </Button>
        )}
      </DialogFooter>
    </form>
  );
};

export default CodeNameMasterFormDialog;
