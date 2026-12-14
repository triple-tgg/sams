"use client";

import { Award } from "lucide-react";
import { MENU } from "@/lib/permission-codes";
import { jobGradeApi } from "@/lib/api/master/code-name-master";
import CodeNameMasterPage from "../_components/CodeNameMasterPage";

const JobGradePage = () => (
  <CodeNameMasterPage
    menuCode={MENU.MASTER_DATA_JOB_GRADE}
    api={jobGradeApi}
    entityLabel="Job Grade"
    title="Job Grades"
    subtitle="Grades used to rank staff jobs."
    icon={Award}
  />
);

export default JobGradePage;
