"use client";

import { Layers } from "lucide-react";
import { MENU } from "@/lib/permission-codes";
import { positionLevelAmo145Api } from "@/lib/api/master/code-name-master";
import CodeNameMasterPage from "../_components/CodeNameMasterPage";

const PositionLevelAmo145Page = () => (
  <CodeNameMasterPage
    menuCode={MENU.MASTER_DATA_POSITION_LEVEL_AMO145}
    api={positionLevelAmo145Api}
    entityLabel="Position Level (AMO145)"
    title="Position Levels (AMO145)"
    subtitle="Levels used for AMO145 department positions."
    icon={Layers}
    codePlaceholder="e.g. L1"
    namePlaceholder="e.g. Accountable Manager"
  />
);

export default PositionLevelAmo145Page;
