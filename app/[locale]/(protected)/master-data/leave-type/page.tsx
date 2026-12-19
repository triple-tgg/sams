"use client";

import { CalendarOff } from "lucide-react";
import { MENU_REF } from "@/lib/permission-codes";
import { staffLeaveTypeApi } from "@/lib/api/master/code-name-master";
import CodeNameMasterPage from "../_components/CodeNameMasterPage";

const LeaveTypePage = () => (
  <CodeNameMasterPage
    menuCode={MENU_REF.MASTER_DATA_LEAVE_TYPE}
    api={staffLeaveTypeApi}
    entityLabel="Leave Type"
    title="Leave Types"
    subtitle="Kinds of leave staff can request, e.g. annual, sick or personal leave."
    icon={CalendarOff}
    codePlaceholder="e.g. ANNUAL"
    namePlaceholder="e.g. Annual Leave"
  />
);

export default LeaveTypePage;
