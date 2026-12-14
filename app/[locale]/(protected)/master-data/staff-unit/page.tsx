"use client";

import { Boxes } from "lucide-react";
import { MENU } from "@/lib/permission-codes";
import { staffUnitApi } from "@/lib/api/master/code-name-master";
import CodeNameMasterPage from "../_components/CodeNameMasterPage";

const StaffUnitPage = () => (
  <CodeNameMasterPage
    menuCode={MENU.MASTER_DATA_STAFF_UNIT}
    api={staffUnitApi}
    entityLabel="Staff Unit"
    title="Staff Units"
    subtitle="Units that staff belong to."
    icon={Boxes}
    codePlaceholder="e.g. LM"
    namePlaceholder="e.g. Line Maintenance"
  />
);

export default StaffUnitPage;
