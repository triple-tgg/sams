"use client";

import { Globe } from "lucide-react";
import { MENU } from "@/lib/permission-codes";
import { nationalTypeApi } from "@/lib/api/master/code-name-master";
import CodeNameMasterPage from "../_components/CodeNameMasterPage";

const NationalTypePage = () => (
  <CodeNameMasterPage
    menuCode={MENU.MASTER_DATA_NATIONAL_TYPE}
    api={nationalTypeApi}
    entityLabel="National Type"
    title="National Types"
    subtitle="Nationality types used for staff."
    icon={Globe}
  />
);

export default NationalTypePage;
