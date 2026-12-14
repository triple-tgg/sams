"use client";

/** Reason for one orange checklist item; tells the parent whether it is complete. */
import { useEffect, useState } from "react";
import type { Reason } from "@/lib/api/roster-platform/common/types";
import { EMPTY_REASON, ReasonPicker, useReasonValid } from "../../flights/_shared/AssignBits";

export interface ReasonState {
  reason: Reason;
  valid: boolean;
}

export function OrangeReason({ code, onChange }: { code: string; onChange: (code: string, r: ReasonState) => void }) {
  const [reason, setReason] = useState<Reason>(EMPTY_REASON);
  const valid = useReasonValid("ROSTER_EDIT", reason);
  useEffect(() => onChange(code, { reason, valid }), [code, reason, valid, onChange]);
  return (
    <div className="pl-7">
      <ReasonPicker context="ROSTER_EDIT" value={reason} onChange={setReason} />
    </div>
  );
}
