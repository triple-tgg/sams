"use client";

import { BadgeCheck } from "lucide-react";
import { MENU } from "@/lib/permission-codes";
import { employmentStatusApi } from "@/lib/api/master/code-name-master";
import CodeNameMasterPage from "../_components/CodeNameMasterPage";

const EmploymentStatusPage = () => (
  <CodeNameMasterPage
    menuCode={MENU.MASTER_DATA_EMPLOYMENT_STATUS}
    api={employmentStatusApi}
    entityLabel="Employment Status"
    title="Employment Statuses"
    subtitle="Statuses that describe how a staff member is employed."
    icon={BadgeCheck}
  />
);

export default EmploymentStatusPage;
