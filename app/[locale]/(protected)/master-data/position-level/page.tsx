"use client";

import { Layers } from "lucide-react";
import { MENU } from "@/lib/permission-codes";
import { positionLevelApi } from "@/lib/api/master/code-name-master";
import CodeNameMasterPage from "../_components/CodeNameMasterPage";

const PositionLevelPage = () => (
  <CodeNameMasterPage
    menuCode={MENU.MASTER_DATA_POSITION_LEVEL}
    api={positionLevelApi}
    entityLabel="Position Level"
    title="Position Levels"
    subtitle="Levels used for department positions."
    icon={Layers}
    codePlaceholder="e.g. L1"
    namePlaceholder="e.g. Manager"
  />
);

export default PositionLevelPage;
