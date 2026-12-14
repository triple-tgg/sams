"use client";

import { Route } from "lucide-react";
import { MENU } from "@/lib/permission-codes";
import { careerTrackApi } from "@/lib/api/master/code-name-master";
import CodeNameMasterPage from "../_components/CodeNameMasterPage";

const CareerTrackPage = () => (
  <CodeNameMasterPage
    menuCode={MENU.MASTER_DATA_CAREER_TRACK}
    api={careerTrackApi}
    entityLabel="Career Track"
    title="Career Tracks"
    subtitle="Career tracks that staff can be placed on."
    icon={Route}
  />
);

export default CareerTrackPage;
